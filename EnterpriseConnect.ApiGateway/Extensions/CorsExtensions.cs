namespace EnterpriseConnect.ApiGateway.Extensions;

public static class CorsExtensions
{
    public const string PolicyName = "GatewayCorsPolicy";

    public static IServiceCollection AddGatewayCors(this IServiceCollection services, IConfiguration configuration)
    {
        var configuredOrigins = (configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>())
            .Select(o => o.Trim().TrimEnd('/'))
            .Where(o => !string.IsNullOrEmpty(o))
            .ToArray();

        services.AddCors(options =>
        {
            options.AddPolicy(PolicyName, policy =>
            {
                policy.SetIsOriginAllowed(origin =>
                      {
                          if (string.IsNullOrWhiteSpace(origin)) return false;
                          var normalizedOrigin = origin.Trim().TrimEnd('/');

                          if (Uri.TryCreate(normalizedOrigin, UriKind.Absolute, out var uri))
                          {
                              // Cho phép domain production https://ec.hugonef.id.vn (và các subdomain *.hugonef.id.vn) + localhost/127.0.0.1
                              if (uri.Host.Equals("ec.hugonef.id.vn", StringComparison.OrdinalIgnoreCase) ||
                                  uri.Host.EndsWith(".hugonef.id.vn", StringComparison.OrdinalIgnoreCase) ||
                                  uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
                                  uri.Host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase))
                              {
                                  return true;
                              }
                          }
                          return configuredOrigins.Contains(normalizedOrigin, StringComparer.OrdinalIgnoreCase);
                      })
                      .AllowAnyHeader()
                      .AllowAnyMethod()
                      .AllowCredentials() // Bắt buộc cho SignalR WebSockets
                      .WithExposedHeaders("Content-Disposition", "X-Correlation-Id", "Retry-After")
                      .SetPreflightMaxAge(TimeSpan.FromMinutes(10));
            });
        });

        return services;
    }
}
